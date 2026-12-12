from django.urls import path
from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework import status
from django.utils import timezone
from database.models import Students,EmailOtps, Tpo
from .service import check, generate_password, reset_pw, send_pw, validate_email, validate_otp
from .Auth import generate_token
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import AllowAny

@permission_classes([AllowAny])
class Signup(APIView):

    def post(self, request):
        email = request.data.get("email")
        if validate_email(email):
            return Response(status=status.HTTP_400_BAD_REQUEST)

        regno = email.split("@")[0].split(".")[1]

        if Students.objects.filter(reg_no=regno).exists():
            return Response(
                {"message": "Already registered"},
                status=status.HTTP_409_CONFLICT
            )

        password = generate_password()
        Students.objects.create(
        reg_no=regno,
        email=email,
        password=password,
        is_active=True,
          created_at=timezone.now()
)

        result = send_pw(password, email)

        if result == status.HTTP_200_OK:
            return Response(
                {"message": "Password sent successfully"},
                status=result
            )

        return Response(
            {"message": "Failed to send password"},
            status=result
        )
    
@permission_classes([AllowAny])
class Login(APIView):
    def post(self, request):
        mail = request.data.get("email")
        password = request.data.get("password")
        domain = mail.rsplit("@", 1)[-1].lower()
        if domain == "muj.manipal.edu":
            user = Students.objects.filter(email=mail).first()
            role = "student"
            user_id = user.reg_no if user else None
        elif domain == "jaipur.manipal.edu":
            user = Tpo.objects.filter(email=mail).first()
            role = "tpo"
            user_id = user.tpo_id if user else None
        else:
            return Response({"message": "Not allowed"}, status=status.HTTP_400_BAD_REQUEST)
        if user and user.password == password:
            token = generate_token(user_id, role)
            return Response({"token": token}, status=status.HTTP_200_OK)
        return Response({"message": "Invalid credentials"}, status=status.HTTP_401_UNAUTHORIZED)
    
@permission_classes({AllowAny})
class resetPassword(APIView):
    def post(self,requet):
       mail= requet.data.get("email")
       if (Students.objects.filter(email=mail).exists()):
        return reset_pw(mail)
       
@permission_classes({AllowAny})
class validateOTP(APIView):
    def post(self, request):
        email = request.data.get("email")
        otp = request.data.get("otp")
        if validate_otp(email, otp):
            return Response({"message": "OTP validated successfully"}, status=status.HTTP_200_OK)
        else:
            return Response({"message": "Invalid OTP"}, status=status.HTTP_400_BAD_REQUEST)
        
@permission_classes({AllowAny})
class changePassword(APIView):
    def post(self, request):
        email = request.data.get("email")
        otp =   request.data.get("otp")
        new_password = request.data.get("new_password")
        if (check(email,otp)):
            user = Students.objects.get(email=email)
            user.password = new_password
            user.save()
            return Response({"message": "Password changed successfully"}, status=status.HTTP_200_OK)



